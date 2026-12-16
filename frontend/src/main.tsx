import React, { FormEvent, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, CheckCircle2, Clock3, MapPin, Menu, Moon, Phone, Plus, Scissors, Sparkles, Star, Sun, Trash2, UserRound, X } from 'lucide-react'
import { dateInput, dateLabel, money, patch, post, put, remove, request, timeLabel } from './api'
import './styles.css'

type Service = { id: number; name: string; description: string; price_kgs: number; price_is_demo: boolean; image_url?: string | null; is_visible: boolean }
type Appointment = { id: number; client_id: number; service_id: number | null; client_name: string; phone: string; service_name: string; price_kgs: number; starts_at: string; ends_at: string; status: string; source: string; comment: string }
type Info = { name: string; master: string; phone: string; experience_years: number; timezone: string; slot_minutes: number; prices_are_demo: boolean; whatsapp_configured: boolean; contacts: { address: string | null; instagram: string | null; map_url: string | null } }
const masterPhoto = '/images/abubakir-master-new.png'
const weekdays = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']
const statusColors: Record<string, string> = { 'Записан': 'blue', 'Пришёл': 'sand', 'Завершено': 'green', 'Не пришёл': 'rose', 'Отменено': 'muted' }

function Wordmark({ light = false }: { light?: boolean }) {
  return <span className={`wordmark ${light ? 'wordmark-light' : ''}`}><span>FATIH</span><small>BARBER CO.</small></span>
}

type Theme = 'day' | 'night'

function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => localStorage.getItem('fatih-theme') === 'night' ? 'night' : 'day')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme === 'night' ? 'dark' : 'light'
    localStorage.setItem('fatih-theme', theme)
  }, [theme])
  return [theme, () => setTheme(current => current === 'day' ? 'night' : 'day')]
}

function ThemeToggle({ theme, onToggle, admin = false }: { theme: Theme; onToggle: () => void; admin?: boolean }) {
  return <button className={`theme-toggle ${admin ? 'admin-theme-toggle' : ''}`} type="button" onClick={onToggle} aria-label={`Включить ${theme === 'day' ? 'ночной' : 'дневной'} режим`} title={`Включить ${theme === 'day' ? 'ночной' : 'дневной'} режим`}>
    {theme === 'day' ? <Moon size={17} /> : <Sun size={17} />}<span>{theme === 'day' ? 'Ночь' : 'День'}</span>
  </button>
}

function App() {
  const [theme, toggleTheme] = useTheme()
  const [info, setInfo] = useState<Info | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [portfolio, setPortfolio] = useState<any[]>([])
  const [reviews, setReviews] = useState<any[]>([])
  const [booking, setBooking] = useState<Service | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const refreshPublic = async () => {
    const [i, s, p, r] = await Promise.all([request<Info>('/public-info'), request<Service[]>('/services'), request<any[]>('/portfolio'), request<any[]>('/reviews')])
    setInfo(i); setServices(s); setPortfolio(p); setReviews(r)
  }
  useEffect(() => { refreshPublic().catch(() => {}) }, [])
  if (location.pathname.startsWith('/admin')) return <AdminApp theme={theme} onToggleTheme={toggleTheme} />
  return <>
    <header className="site-header"><a href="#top" aria-label="FATIH BARBER CO."><Wordmark /></a>
      <nav className={menuOpen ? 'nav-open' : ''}>
        {[['Услуги', '#services'], ['Мастер', '#master'], ['Работы', '#portfolio'], ['Отзывы', '#reviews'], ['Контакты', '#contacts']].map(([label, href]) => <a key={href} onClick={() => setMenuOpen(false)} href={href}>{label}</a>)}
        <button className="button button-dark nav-book" onClick={() => { setBooking(services[0] || { id: 0, name: '', description: '', price_kgs: 0, is_visible: true }); setMenuOpen(false) }}>Записаться <ArrowUpRight size={15} /></button>
      </nav>
      <ThemeToggle theme={theme} onToggle={toggleTheme} /><button className="mobile-menu" aria-label="Открыть меню" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
    </header>

    <main id="top">
      <section className="hero wrap">
        <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> БАРБЕРШОП · МУЖСКОЙ СТИЛЬ</div>
          <h1>Точность<br />в каждой <em>детали.</em></h1>
          <p className="hero-intro">Хорошая стрижка не требует объяснений. Спокойная атмосфера, внимание к форме и результат, который остаётся с вами каждый день.</p>
          <div className="hero-actions"><button className="button button-dark button-large" onClick={() => setBooking(services[0] || { id: 0, name: '', description: '', price_kgs: 0, is_visible: true })}>Записаться онлайн <ArrowUpRight size={17} /></button><a className="text-link" href="#services">Посмотреть услуги <ArrowDownRight size={16} /></a></div>
          <div className="hero-meta"><span><span className="live-dot" /> БОЛЕЕ 2 ЛЕТ ОПЫТА</span><span className="meta-rule" /><span>ОДИН МАСТЕР · ЛИЧНЫЙ ПОДХОД</span></div>
        </div>
        <div className="hero-visual"><div className="photo-frame"><img src={masterPhoto} alt="Abubakir Mirkamiljanow" /><div className="photo-shade" /></div><div className="hero-portrait-tag"><span>МАСТЕР</span><strong>Abubakir<br />Mirkamiljanow</strong></div><div className="hero-index">01 <span /> 04</div></div>
        <div className="hero-side-note">FATIH BARBER CO. <span>—</span> YOUR STYLE, IN ITS BEST FORM</div>
      </section>

      <section className="intro-strip"><div className="wrap intro-grid"><span className="section-kicker">01 / О ФИЛОСОФИИ</span><p>Мы верим, что стиль начинается с <em>точной формы.</em> Ничего лишнего — только мастерство, внимание к деталям и ваше время, проведённое с комфортом.</p><span className="intro-mark">F.</span></div></section>

      <section className="section wrap" id="services"><div className="section-head"><div><span className="section-kicker">02 / НАШИ УСЛУГИ</span><h2>Ваш стиль.<br /><em>Ваша форма.</em></h2></div><p className="section-note">Каждая услуга — это внимание к деталям и результат, который подходит именно вам.</p></div>
        <div className="services-grid">{services.map((service, i) => <article className="service-card" key={service.id}><div className="service-top"><span className="service-number">0{i + 1}</span><span className="service-arrow"><ArrowUpRight size={17} /></span></div><div className="service-icon">{service.image_url?<img src={service.image_url} alt=""/>:<Scissors size={19} strokeWidth={1.5} />}</div><h3>{service.name}</h3><p>{service.description}</p><div className="service-bottom"><strong>{money(service.price_kgs)}</strong><button onClick={() => setBooking(service)}>Выбрать <ArrowRight size={14} /></button></div></article>)}</div>
        {services.some(s=>s.price_is_demo) && <p className="demo-note"><span /> Цены демонстрационные. Подтвердите их в панели мастера перед запуском сайта.</p>}
      </section>

      <section className="master-section" id="master"><div className="master-image"><img src={masterPhoto} alt="Abubakir Mirkamiljanow в барбершопе" /></div><div className="master-content"><span className="section-kicker">03 / ВАШ МАСТЕР</span><h2>Знакомьтесь,<br /><em>Abubakir.</em></h2><p className="master-lead">«Моя работа — помочь вам почувствовать себя уверенно. Для этого важна каждая линия и каждый штрих».</p><div className="master-detail"><span className="detail-icon"><Scissors size={17} /></span><div><strong>Abubakir Mirkamiljanow</strong><small>Барбер · Более 2 лет опыта</small></div></div><button className="button button-outline" onClick={() => setBooking(services[0] || { id: 0, name: '', description: '', price_kgs: 0, is_visible: true })}>Записаться к Abubakir <ArrowUpRight size={16} /></button><span className="master-watermark">FATIH</span></div></section>

      <section className="section wrap portfolio-section" id="portfolio"><div className="section-head"><div><span className="section-kicker">04 / ПОРТФОЛИО</span><h2>Работы,<br /><em>которые говорят.</em></h2></div><span className="section-note">Форма, фактура, характер.<br />Здесь — результат нашей работы.</span></div>
        {portfolio.length ? <div className="portfolio-grid">{portfolio.map((item, i) => <figure className={`portfolio-item port-${i % 3}`} key={item.id}><img src={item.image_url} alt={item.caption || `Работа ${i + 1}`} /><figcaption>{item.caption || `Работа №${String(i + 1).padStart(2, '0')}`}</figcaption></figure>)}</div> : <div className="portfolio-empty"><div className="empty-frame"><Scissors size={25} strokeWidth={1.25} /><span>F.</span></div><div><strong>Новые работы скоро появятся</strong><p>Подборка стрижек и образов мастера.</p></div></div>}
      </section>

      <section className="review-section" id="reviews"><div className="wrap"><div className="section-head"><div><span className="section-kicker">05 / ОТЗЫВЫ ГОСТЕЙ</span><h2>Слова, которые<br /><em>важны.</em></h2></div><button className="button button-outline" onClick={() => setReviewOpen(true)}>Оставить отзыв <ArrowUpRight size={16} /></button></div>
        {reviews.length ? <div className="review-grid">{reviews.slice(0, 3).map(r => <article className="review-card" key={r.id}><div className="stars">{Array.from({ length: r.rating }, (_, i) => <Star size={14} fill="currentColor" key={i} />)}</div><p>“{r.text}”</p><strong>{r.author_name}</strong><small>Гость FATIH BARBER CO.</small></article>)}</div> : <div className="reviews-empty"><span className="stars"><Star size={16} /><Star size={16} /><Star size={16} /><Star size={16} /><Star size={16} /></span><p>Ваше мнение станет частью истории FATIH BARBER CO.</p><button className="text-link" onClick={() => setReviewOpen(true)}>Поделиться впечатлением <ArrowRight size={15} /></button></div>}
      </div></section>

      <section className="booking-banner"><div className="wrap banner-inner"><div><span className="section-kicker section-kicker-light">ВАШЕ ВРЕМЯ — ВАШ СТИЛЬ</span><h2>Начнём с<br /><em>хорошей формы.</em></h2></div><button className="button button-light button-large" onClick={() => setBooking(services[0] || { id: 0, name: '', description: '', price_kgs: 0, is_visible: true })}>Выбрать время <ArrowUpRight size={17} /></button><span className="banner-orbit">F.</span></div></section>

      <section className="contact-section wrap" id="contacts"><div><span className="section-kicker">06 / КОНТАКТЫ</span><h2>Будем<br /><em>на связи.</em></h2><p className="contact-copy">Есть вопрос или хотите уточнить детали? Позвоните мастеру — он поможет с выбором услуги и времени.</p><a className="contact-phone" href="tel:+996554457525"><Phone size={18} /> +996 554 457 525 <ArrowUpRight size={15} /></a></div><div className="contact-card"><span className="contact-card-mark"><MapPin size={19} /></span><span className="section-kicker">ЛОКАЦИЯ</span><strong>Точный адрес</strong><p>Свяжитесь с мастером, чтобы уточнить адрес и удобное время.</p><a href="tel:+996554457525">Связаться <ArrowUpRight size={14} /></a><div className="contact-lines"><i /><i /><i /><i /></div></div></section>
    </main>

    <footer className="site-footer"><div className="wrap footer-main"><Wordmark light /><p>Точность в каждой детали.<br />Хорошая форма — ваше уверенное начало.</p><a className="footer-phone" href="tel:+996554457525"><Phone size={15} /> +996 554 457 525</a><a className="admin-entry" href="/admin">Вход мастера <ArrowUpRight size={12} /></a></div><div className="wrap footer-bottom"><span>© {new Date().getFullYear()} FATIH BARBER CO.</span><span>shukurullaev.01</span><a href="#top">Наверх ↑</a></div></footer>

    {booking && <BookingModal service={booking.id ? booking : null} services={services} onClose={() => setBooking(null)} />}
    {reviewOpen && <ReviewModal onClose={() => setReviewOpen(false)} />}
  </>
}

function BookingModal({ service: initial, services, onClose }: { service: Service | null; services: Service[]; onClose: () => void }) {
  const [serviceId, setServiceId] = useState(initial?.id || services[0]?.id || 0)
  const [day, setDay] = useState(dateInput())
  const [slots, setSlots] = useState<string[]>([])
  const [time, setTime] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState<any>(null)
  const selected = services.find(s => s.id === serviceId)
  useEffect(() => { if (!serviceId && services[0]) setServiceId(services[0].id) }, [serviceId, services])
  useEffect(() => { if (serviceId && day) request<{ slots: string[] }>(`/availability?service_id=${serviceId}&day=${day}`).then(r => { setSlots(r.slots); setTime('') }).catch(e => setError(e.message)) }, [serviceId, day])
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true)
    try {
      const result = await post<any>('/appointments', { service_id: serviceId, starts_at: time, name, phone, consent })
      setConfirmed(result)
    } catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><div className="booking-modal" role="dialog" aria-modal="true"><button className="modal-close" onClick={onClose} aria-label="Закрыть"><X /></button>
    {confirmed ? <div className="success-state"><span className="success-check"><Check size={24} /></span><span className="section-kicker">ЗАПИСЬ СОЗДАНА</span><h2>До встречи,<br /><em>{name.split(' ')[0]}.</em></h2><p>Вы записаны на услугу «{confirmed.appointment.service_name}» — {dateLabel(confirmed.appointment.starts_at, { weekday: 'long' })}, {timeLabel(confirmed.appointment.starts_at)}.</p><div className="success-info"><CheckCircle2 size={18} /><span>Запись подтверждена. Сохраните ссылку, чтобы при необходимости отменить визит.</span></div><a className="button button-dark" href={confirmed.cancellation_url}>Перейти к управлению записью <ArrowUpRight size={16} /></a>{!confirmed.whatsapp_notification_queued && <small className="fine-note">Сообщения WhatsApp пока не подключены. Данные записи сохранены.</small>}</div> : <><div className="booking-modal-head"><span className="section-kicker">ОНЛАЙН-ЗАПИСЬ · 1 / 1</span><h2>Выберите<br /><em>своё время.</em></h2><p>Без регистрации. Запись подтверждается сразу.</p></div>
      <form onSubmit={submit} className="booking-form"><label className="field-label">УСЛУГА<select value={serviceId} required onChange={e => setServiceId(Number(e.target.value))}>{services.map(s => <option value={s.id} key={s.id}>{s.name} · {money(s.price_kgs)}</option>)}</select></label>
        <label className="field-label">ДАТА<input type="date" value={day} min={dateInput()} max={dateInput(new Date(Date.now() + 90 * 86400000))} onChange={e => setDay(e.target.value)} required /></label>
        <div className="field-label">СВОБОДНОЕ ВРЕМЯ<div className="slot-grid">{slots.length ? slots.map(slot => <button type="button" className={`slot-button ${time === slot ? 'selected' : ''}`} key={slot} onClick={() => setTime(slot)}>{timeLabel(slot)}</button>) : <span className="no-slots">На эту дату нет свободных окон.</span>}</div></div>
        <div className="form-two"><label className="field-label">ВАШЕ ИМЯ<input value={name} onChange={e => setName(e.target.value)} placeholder="Как к вам обращаться" autoComplete="name" required minLength={2} maxLength={120} /></label><label className="field-label">WHATSAPP<input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+996 ___ ___ ___" autoComplete="tel" required minLength={7} maxLength={40} /></label></div>
        <label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required /><span>Согласен(на) на обработку имени и номера телефона для оформления и управления записью.</span></label>
        {error && <p className="form-error">{error}</p>}<button className="button button-dark button-large submit-booking" disabled={!time || loading || !selected}>{loading ? 'Сохраняем…' : 'Подтвердить запись'} <ArrowUpRight size={16} /></button><small className="fine-note">Длительность слота: 30 минут. Услуга и выбранное время будут сохранены в системе.</small></form></>}
  </div></div>
}

function ReviewModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(''); const [rating, setRating] = useState(5); const [text, setText] = useState(''); const [sent, setSent] = useState(false); const [error, setError] = useState('')
  const submit = async (e: FormEvent) => { e.preventDefault(); try { await post('/reviews', { author_name: name, rating, text }); setSent(true) } catch (e: any) { setError(e.message) } }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><div className="small-modal"><button className="modal-close" onClick={onClose}><X /></button>{sent ? <div className="success-state"><span className="success-check"><Check size={24} /></span><h2>Спасибо<br /><em>за отзыв.</em></h2><p>Мастер проверит его перед публикацией.</p></div> : <><span className="section-kicker">ВАШ ОТЗЫВ</span><h2>Поделитесь<br /><em>впечатлением.</em></h2><form className="booking-form" onSubmit={submit}><label className="field-label">ВАШЕ ИМЯ<input value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={100} /></label><div className="field-label">ОЦЕНКА<div className="rating-choice">{[1,2,3,4,5].map(n => <button type="button" key={n} aria-label={`${n} звёзд`} className={rating >= n ? 'active' : ''} onClick={() => setRating(n)}><Star fill="currentColor" /></button>)}</div></div><label className="field-label">ОТЗЫВ<textarea value={text} onChange={e => setText(e.target.value)} required minLength={5} maxLength={2000} rows={4} /></label>{error && <p className="form-error">{error}</p>}<button className="button button-dark">Отправить на проверку <ArrowUpRight size={16} /></button></form></>}</div></div>
}

function AdminApp({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const [user, setUser] = useState<any>(null); const [checking, setChecking] = useState(true)
  useEffect(() => { request('/admin/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setChecking(false)) }, [])
  if (checking) return <div className="admin-loading"><span className="loader" /> Загружаем панель…</div>
  return user ? <AdminShell user={user} onLogout={() => setUser(null)} theme={theme} onToggleTheme={onToggleTheme} /> : <AdminLogin onSuccess={setUser} theme={theme} onToggleTheme={onToggleTheme} />
}

function AdminLogin({ onSuccess, theme, onToggleTheme }: { onSuccess: (u: any) => void; theme: Theme; onToggleTheme: () => void }) {
  const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent) => { e.preventDefault(); setError(''); setLoading(true); try { onSuccess(await post('/admin/auth/login', { username, password })) } catch (e: any) { setError(e.message) } finally { setLoading(false) } }
  return <div className="login-page"><a href="/" className="login-back"><ArrowLeft size={15} /> На сайт</a><ThemeToggle theme={theme} onToggle={onToggleTheme} admin /><div className="login-card"><Wordmark /><span className="section-kicker">ПАНЕЛЬ МАСТЕРА</span><h1>С возвращением.</h1><p>Войдите, чтобы управлять расписанием и записями.</p><form className="booking-form" onSubmit={submit}><label className="field-label">ЛОГИН<input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" required /></label><label className="field-label">ПАРОЛЬ<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></label>{error && <p className="form-error">{error}</p>}<button className="button button-dark button-large" disabled={loading}>{loading ? 'Входим…' : 'Войти'} <ArrowRight size={16} /></button></form><small className="fine-note">Первый вход настраивается локально командой из инструкции.</small></div></div>
}

const adminNav = [
  { id: 'overview', label: 'Обзор', icon: CalendarDays }, { id: 'appointments', label: 'Записи', icon: Clock3 }, { id: 'calendar', label: 'Календарь', icon: CalendarDays }, { id: 'clients', label: 'Клиенты', icon: UserRound }, { id: 'services', label: 'Услуги', icon: Scissors }, { id: 'portfolio', label: 'Портфолио', icon: Sparkles }, { id: 'reviews', label: 'Отзывы', icon: Star }, { id: 'schedule', label: 'Расписание', icon: Clock3 },
]

function AdminShell({ user, onLogout, theme, onToggleTheme }: { user: any; onLogout: () => void; theme: Theme; onToggleTheme: () => void }) {
  const pageFromPath = () => location.pathname.split('/')[2] || 'overview'
  const [page, setPage] = useState(pageFromPath); const [mobileNav, setMobileNav] = useState(false); const [error, setError] = useState('')
  const navigate = useNavigate()
  useEffect(() => { navigate(`/admin/${page}`, { replace: true }) }, [page])
  const logout = async () => { try { await post('/admin/auth/logout', {}) } catch {} onLogout(); navigate('/admin') }
  const changePage = (p: string) => { setPage(p); setMobileNav(false); setError('') }
  return <div className="admin-layout"><aside className={`admin-sidebar ${mobileNav ? 'sidebar-open' : ''}`}><a href="/" className="admin-brand"><Wordmark /><span className="admin-caption">МАСТЕРСКАЯ</span></a><nav>{adminNav.map(item => <button key={item.id} onClick={() => changePage(item.id)} className={page === item.id ? 'active' : ''}><item.icon size={17} />{item.label}{page === item.id && <span className="nav-current" />}</button>)}</nav><div className="sidebar-bottom"><div className="admin-user-avatar">{(user.username || 'М').slice(0,1).toUpperCase()}</div><div><strong>{user.username}</strong><small>Мастер · FATIH</small></div><button className="logout-icon" aria-label="Выйти" title="Выйти" onClick={logout}><ArrowUpRight size={16} /></button></div></aside><div className="admin-main"><header className="admin-topbar"><button className="admin-mobile-menu" onClick={() => setMobileNav(!mobileNav)}><Menu size={20} /></button><span className="admin-breadcrumb">FATIH <span>/</span> {adminNav.find(x => x.id === page)?.label}</span><ThemeToggle theme={theme} onToggle={onToggleTheme} admin /><a href="/" target="_blank" rel="noreferrer" className="view-site">Открыть сайт <ArrowUpRight size={14} /></a></header><main className="admin-content">{error && <div className="admin-error">{error}<button onClick={() => setError('')}><X size={14} /></button></div>}<AdminPage page={page} setError={setError} /></main></div></div>
}

function AdminPage({ page, setError }: { page: string; setError: (s: string) => void }) {
  if (page === 'overview') return <Dashboard setError={setError} />
  if (page === 'appointments') return <Appointments setError={setError} />
  if (page === 'calendar') return <CalendarPageEnhanced setError={setError} />
  if (page === 'clients') return <Clients setError={setError} />
  if (page === 'services') return <ServicesAdmin setError={setError} />
  if (page === 'portfolio') return <PortfolioAdmin setError={setError} />
  if (page === 'reviews') return <ReviewsAdmin setError={setError} />
  if (page === 'schedule') return <ScheduleAdmin setError={setError} />
  return <Dashboard setError={setError} />
}

function PageHeader({ overline, title, children }: { overline: string; title: string; children?: React.ReactNode }) { return <div className="admin-page-head"><div><span className="section-kicker">{overline}</span><h1>{title}</h1></div>{children}</div> }
function Dashboard({ setError }: { setError: (s: string) => void }) {
  const [data, setData] = useState<any>(null); const [today, setToday] = useState(dateInput())
  useEffect(() => { request('/admin/dashboard').then(setData).catch(e => setError(e.message)) }, [])
  if (!data) return <div className="loading-line"><span className="loader" />Загружаем данные</div>
  return <><PageHeader overline="ПАНЕЛЬ МАСТЕРА · СЕГОДНЯ" title="Добрый день."><span className="admin-date-label"><CalendarDays size={15} />{new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Bishkek' }).format(new Date())}</span></PageHeader><div className="stats-grid"><div className="stat-card stat-primary"><span>ЗАПИСИ СЕГОДНЯ</span><strong>{data.today_count}</strong><small><CalendarDays size={14} /> На сегодня</small><span className="stat-watermark">F.</span></div><div className="stat-card"><span>КЛИЕНТЫ</span><strong>{data.client_count}</strong><small><UserRound size={14} /> Всего в базе</small></div><div className="stat-card"><span>БЛИЖАЙШАЯ ЗАПИСЬ</span><strong className="stat-next">{data.upcoming[0] ? timeLabel(data.upcoming[0].starts_at) : '—'}</strong><small>{data.upcoming[0] ? `${data.upcoming[0].client_name} · ${dateLabel(data.upcoming[0].starts_at)}` : 'Пока нет предстоящих записей'}</small></div></div><div className="admin-panel"><div className="panel-head"><div><span className="section-kicker">РАСПИСАНИЕ</span><h2>Записи на сегодня</h2></div><span className="count-pill">{data.today.length} всего</span></div>{data.today.length ? <div className="appointment-list">{data.today.map((a: Appointment) => <AppointmentRow key={a.id} row={a} compact />)}</div> : <div className="admin-empty"><span className="empty-icon"><CalendarDays size={19} /></span><strong>Сегодня записей пока нет</strong><p>Новые записи появятся здесь автоматически.</p></div>}</div><div className="admin-panel"><div className="panel-head"><div><span className="section-kicker">СЛЕДУЮЩИЕ ВИЗИТЫ</span><h2>Ближайшие записи</h2></div></div>{data.upcoming.length ? <div className="appointment-list">{data.upcoming.map((a: Appointment) => <AppointmentRow key={a.id} row={a} compact />)}</div> : <div className="admin-empty slim"><p>Предстоящих записей пока нет.</p></div>}</div></>
}

function AppointmentRow({ row, compact = false, onChange }: { row: Appointment; compact?: boolean; onChange?: () => void }) {
  return <div className="appointment-row"><span className="appointment-time">{timeLabel(row.starts_at)}</span><div className="appointment-client"><strong>{row.client_name}</strong><small>{row.service_name} · {row.phone}</small></div><span className={`status-pill ${statusColors[row.status] || 'muted'}`}>{row.status}</span>{!compact && <span className="appointment-price">{money(row.price_kgs)}</span>}{onChange && <button className="icon-action" onClick={onChange} aria-label="Изменить"><ArrowUpRight size={15} /></button>}</div>
}

function Appointments({ setError }: { setError: (s: string) => void }) {
  const [rows, setRows] = useState<Appointment[]>([]); const [filter, setFilter] = useState(''); const [selected, setSelected] = useState<Appointment | null>(null); const [reschedule, setReschedule] = useState<Appointment | null>(null)
  const load = () => request<Appointment[]>(`/admin/appointments${filter ? `?status=${encodeURIComponent(filter)}` : ''}`).then(setRows).catch(e => setError(e.message))
  useEffect(() => { load() }, [filter])
  const update = async (id: number, status: string) => { try { await patch(`/admin/appointments/${id}`, { status }); await load() } catch (e: any) { setError(e.message) } }
  return <><PageHeader overline="РАБОТА С КЛИЕНТАМИ" title="Записи"><button className="button button-dark" onClick={() => setSelected({ id: 0, client_id: 0, service_id: null, client_name: '', phone: '', service_name: '', price_kgs: 0, starts_at: '', ends_at: '', status: 'Записан', source: 'admin', comment: '' })}><Plus size={15} /> Создать запись</button></PageHeader><div className="filter-bar"><span>{rows.length} записей</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="">Все статусы</option>{['Записан','Пришёл','Завершено','Не пришёл','Отменено'].map(x => <option key={x}>{x}</option>)}</select></div><div className="admin-panel table-panel">{rows.length ? <div className="appointment-list">{rows.map(row => <div className="appointment-row appointment-full" key={row.id}><span className="appointment-date">{dateLabel(row.starts_at, { weekday: 'short' })}<b>{new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Bishkek' }).format(new Date(row.starts_at))}</b><small>{timeLabel(row.starts_at)}</small></span><div className="appointment-client"><strong>{row.client_name}</strong><small>{row.phone} · {row.service_name}</small></div><span className={`status-pill ${statusColors[row.status] || 'muted'}`}>{row.status}</span><select value={row.status} onChange={e => update(row.id, e.target.value)} aria-label="Статус"><option>Записан</option><option>Пришёл</option><option>Завершено</option><option>Не пришёл</option><option>Отменено</option></select><button className="button button-soft" onClick={()=>setReschedule(row)}>Перенести</button></div>)}</div> : <div className="admin-empty"><CalendarDays size={22} /><strong>Записей не найдено</strong><p>Выберите другой фильтр или добавьте запись вручную.</p><button className="text-link" onClick={() => setSelected({ id: 0, client_id: 0, service_id: null, client_name: '', phone: '', service_name: '', price_kgs: 0, starts_at: '', ends_at: '', status: 'Записан', source: 'admin', comment: '' })}>Создать запись <ArrowRight size={15} /></button></div>}</div>{selected && <ManualBookingModal onClose={() => setSelected(null)} onSaved={() => { setSelected(null); load() }} setError={setError} />}{reschedule&&<RescheduleModal row={reschedule} onClose={()=>setReschedule(null)} onSaved={()=>{setReschedule(null);load()}} setError={setError}/>}</>
}

function RescheduleModal({row,onClose,onSaved,setError}:{row:Appointment;onClose:()=>void;onSaved:()=>void;setError:(s:string)=>void}) {
  const [day,setDay]=useState(dateInput(new Date(row.starts_at)));const [slots,setSlots]=useState<string[]>([]);const [time,setTime]=useState(row.starts_at);const [busy,setBusy]=useState(false)
  useEffect(()=>{if(!row.service_id)return;request<{slots:string[]}>(`/availability?service_id=${row.service_id}&day=${day}`).then(r=>{const next=[...r.slots];if(dateInput(new Date(row.starts_at))===day&&!next.includes(row.starts_at))next.push(row.starts_at);next.sort();setSlots(next);setTime(dateInput(new Date(row.starts_at))===day?row.starts_at:'')}).catch(e=>setError(e.message))},[day,row])
  const save=async()=>{if(!time)return;setBusy(true);try{await patch(`/admin/appointments/${row.id}`,{starts_at:time});onSaved()}catch(e:any){setError(e.message)}finally{setBusy(false)}}
  return <div className="modal-backdrop"><div className="small-modal"><button className="modal-close" onClick={onClose}><X/></button><span className="section-kicker">ИЗМЕНИТЬ ВРЕМЯ · #{row.id}</span><h2>{row.client_name}<br/><em>перенос визита.</em></h2><p className="client-modal-phone">{row.service_name} · {row.phone}</p><div className="booking-form"><label className="field-label">НОВАЯ ДАТА<input type="date" min={dateInput()} value={day} onChange={e=>setDay(e.target.value)}/></label><div className="field-label">СВОБОДНОЕ ВРЕМЯ<div className="slot-grid">{slots.length?slots.map(s=><button key={s} type="button" className={`slot-button ${time===s?'selected':''}`} onClick={()=>setTime(s)}>{timeLabel(s)}</button>):<span className="no-slots">На эту дату нет окон.</span>}</div></div><button className="button button-dark" disabled={!time||busy} onClick={save}>{busy?'Сохраняем…':'Сохранить новое время'} <Check size={15}/></button></div></div></div>
}

function ManualBookingModal({ onClose, onSaved, setError }: { onClose: () => void; onSaved: () => void; setError: (s: string) => void }) {
  const [services, setServices] = useState<Service[]>([]); const [service, setService] = useState(0); const [day, setDay] = useState(dateInput()); const [slots, setSlots] = useState<string[]>([]); const [time, setTime] = useState(''); const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [comment, setComment] = useState('')
  useEffect(() => { request<Service[]>('/admin/services').then(s => { const visible = s.filter(x => x.is_visible); setServices(visible); if (visible[0]) setService(visible[0].id) }).catch(e => setError(e.message)) }, [])
  useEffect(() => { if (service && day) request<{slots:string[]}>(`/availability?service_id=${service}&day=${day}`).then(r => {setSlots(r.slots);setTime('')}).catch(e => setError(e.message)) }, [service, day])
  const save = async (e: FormEvent) => { e.preventDefault(); try { await post('/admin/appointments', { service_id: service, starts_at: time, name, phone, consent: true, comment }); onSaved() } catch (e:any) { setError(e.message) } }
  return <div className="modal-backdrop"><div className="small-modal"><button className="modal-close" onClick={onClose}><X /></button><span className="section-kicker">РУЧНАЯ ЗАПИСЬ</span><h2>Добавить<br /><em>визит.</em></h2><form className="booking-form" onSubmit={save}><label className="field-label">ИМЯ КЛИЕНТА<input required minLength={2} value={name} onChange={e=>setName(e.target.value)} /></label><label className="field-label">ТЕЛЕФОН<input required value={phone} onChange={e=>setPhone(e.target.value)} /></label><label className="field-label">УСЛУГА<select value={service} onChange={e=>setService(+e.target.value)}>{services.map(s=><option key={s.id} value={s.id}>{s.name} · {money(s.price_kgs)}</option>)}</select></label><label className="field-label">ДАТА<input type="date" min={dateInput()} value={day} onChange={e=>setDay(e.target.value)} required /></label><div className="field-label">ВРЕМЯ<div className="slot-grid">{slots.length?slots.map(s=><button type="button" className={`slot-button ${time===s?'selected':''}`} key={s} onClick={()=>setTime(s)}>{timeLabel(s)}</button>):<span className="no-slots">Нет свободного времени</span>}</div></div><label className="field-label">КОММЕНТАРИЙ<textarea value={comment} onChange={e=>setComment(e.target.value)} rows={3} /></label><button className="button button-dark button-large" disabled={!time}>Создать запись <Check size={16} /></button></form></div></div>
}

function CalendarPage({ setError }: { setError: (s: string) => void }) {
  const [day, setDay] = useState(dateInput()); const [mode, setMode] = useState('День'); const [rows, setRows] = useState<Appointment[]>([])
  const range = useMemo(() => { const d = new Date(`${day}T12:00:00`); const start = mode === 'Неделя' ? new Date(d.getTime() - ((d.getDay() + 6) % 7) * 86400000) : mode === 'Месяц' ? new Date(d.getFullYear(), d.getMonth(), 1) : d; const end = mode === 'Неделя' ? new Date(start.getTime() + 6 * 86400000) : mode === 'Месяц' ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : start; return [dateInput(start), dateInput(end)] }, [day, mode])
  useEffect(() => { request<Appointment[]>(`/admin/appointments?from_date=${range[0]}&to_date=${range[1]}`).then(setRows).catch(e=>setError(e.message)) }, [range[0], range[1]])
  return <><PageHeader overline="РАСПИСАНИЕ ВИЗИТОВ" title="Календарь"><label className="date-picker"><CalendarDays size={15} /><input type="date" value={day} onChange={e=>setDay(e.target.value)} /></label></PageHeader><div className="calendar-toolbar"><div className="segmented">{['День','Неделя','Месяц'].map(x=><button key={x} className={mode===x?'active':''} onClick={()=>setMode(x)}>{x}</button>)}</div><button className="today-button" onClick={()=>setDay(dateInput())}>Сегодня</button></div><div className="calendar-summary"><strong>{mode==='Месяц'?new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric'}).format(new Date(`${day}T12:00:00`)):mode==='Неделя'?`${dateLabel(range[0])} — ${dateLabel(range[1])}`:new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${day}T12:00:00`))}</strong><span>{rows.length} {rows.length===1?'визит':'визитов'}</span></div><div className="admin-panel table-panel">{rows.length?<div className="appointment-list">{rows.map(a=><AppointmentRow key={a.id} row={a} />)}</div>:<div className="admin-empty"><CalendarDays size={22}/><strong>Записей в этот период нет</strong><p>Свободное время рассчитывается по заданному расписанию.</p></div>}</div></>
}

function CalendarPageEnhanced({ setError }: { setError: (s: string) => void }) {
  const [day, setDay] = useState(dateInput())
  const [mode, setMode] = useState('День')
  const [rows, setRows] = useState<Appointment[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [serviceId, setServiceId] = useState(0)
  const [free, setFree] = useState<Record<string, string[]>>({})
  const range = useMemo(() => {
    const d = new Date(`${day}T12:00:00`)
    const start = mode === 'Неделя' ? new Date(d.getTime() - ((d.getDay() + 6) % 7) * 86400000) : mode === 'Месяц' ? new Date(d.getFullYear(), d.getMonth(), 1) : d
    const end = mode === 'Неделя' ? new Date(start.getTime() + 6 * 86400000) : mode === 'Месяц' ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : start
    return [dateInput(start), dateInput(end)]
  }, [day, mode])
  const days = useMemo(() => {
    const result: string[] = []
    const end = new Date(`${range[1]}T12:00:00`)
    for (let d = new Date(`${range[0]}T12:00:00`); d <= end; d = new Date(d.getTime() + 86400000)) result.push(dateInput(d))
    return result
  }, [range[0], range[1]])
  useEffect(() => { request<Service[]>('/admin/services').then(s => { const v = s.filter(x => x.is_visible); setServices(v); if (v[0]) setServiceId(v[0].id) }).catch(e => setError(e.message)) }, [])
  useEffect(() => {
    request<Appointment[]>(`/admin/appointments?from_date=${range[0]}&to_date=${range[1]}`).then(setRows).catch(e => setError(e.message))
    if (serviceId) request<any>(`/admin/calendar/free-slots?from_date=${range[0]}&to_date=${range[1]}&service_id=${serviceId}`).then(r => setFree(Object.fromEntries(r.days.map((x: any) => [x.date, x.slots])))).catch(e => setError(e.message))
  }, [range[0], range[1], serviceId])
  const rowsFor = (key: string) => rows.filter(a => dateInput(new Date(a.starts_at)) === key)
  const offset = (new Date(`${range[0]}T12:00:00`).getDay() + 6) % 7
  const summary = mode === 'Месяц' ? new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'Asia/Bishkek' }).format(new Date(`${day}T12:00:00`)) : mode === 'Неделя' ? `${dateLabel(range[0])} — ${dateLabel(range[1])}` : new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bishkek' }).format(new Date(`${day}T12:00:00`))
  const openDay = (d: string) => { setDay(d); setMode('День') }
  return <><PageHeader overline="РАСПИСАНИЕ ВИЗИТОВ" title="Календарь"><div className="calendar-head-actions"><label className="date-picker"><CalendarDays size={15}/><input type="date" value={day} onChange={e => setDay(e.target.value)}/></label><select className="calendar-service" value={serviceId} onChange={e => setServiceId(+e.target.value)}>{services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div></PageHeader><div className="calendar-toolbar"><div className="segmented">{['День','Неделя','Месяц'].map(x => <button key={x} className={mode === x ? 'active' : ''} onClick={() => setMode(x)}>{x}</button>)}</div><button className="today-button" onClick={() => setDay(dateInput())}>Сегодня</button></div><div className="calendar-summary"><strong>{summary}</strong><span>{rows.length} визитов · слоты по 30 минут</span></div>
    {mode === 'День' ? <div className="calendar-day-view"><section className="admin-panel calendar-column"><div className="panel-head"><div><span className="section-kicker">ЗАНЯТО</span><h2>{rowsFor(day).length} визитов</h2></div></div>{rowsFor(day).length ? <div className="appointment-list">{rowsFor(day).map(a => <AppointmentRow key={a.id} row={a}/>)}</div> : <div className="admin-empty slim"><p>Записей на этот день нет.</p></div>}</section><section className="admin-panel calendar-column"><div className="panel-head"><div><span className="section-kicker">СВОБОДНО</span><h2>{(free[day] || []).length} окон</h2></div></div>{free[day]?.length ? <div className="free-slots-panel">{free[day].map(s => <span className="free-slot" key={s}>{timeLabel(s)}</span>)}</div> : <div className="admin-empty slim"><p>Нет окон. Проверьте расписание мастера.</p></div>}</section></div> : mode === 'Неделя' ? <div className="week-grid">{days.map(d => <article className="week-day" key={d}><button className="week-day-head" onClick={() => openDay(d)}><small>{new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'Asia/Bishkek' }).format(new Date(`${d}T12:00:00`))}</small><strong>{Number(d.slice(-2))}</strong></button><div className="week-day-visits">{rowsFor(d).map(a => <span key={a.id} title={`${timeLabel(a.starts_at)} · ${a.client_name}`}><b>{timeLabel(a.starts_at)}</b> {a.client_name}</span>)}</div><div className="week-day-free">{(free[d] || []).slice(0, 4).map(s => <small key={s}>{timeLabel(s)}</small>)}{(free[d] || []).length > 4 && <small className="more-slots">+{free[d].length - 4}</small>}</div></article>)}</div> : <><div className="month-weekdays">{['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'].map(x => <span key={x}>{x}</span>)}</div><div className="month-grid">{Array.from({ length: offset }, (_, i) => <div className="month-blank" key={`blank-${i}`}/>)}{days.map(d => <button className={`month-day ${d === day ? 'selected' : ''}`} key={d} onClick={() => openDay(d)}><span>{Number(d.slice(-2))}</span>{rowsFor(d).length > 0 && <small>{rowsFor(d).length} виз.</small>}{(free[d] || []).length > 0 && <i title={`${free[d].length} свободных слотов`}/>}</button>)}</div></>}
  </>
}

function Clients({ setError }: { setError: (s: string) => void }) {
  const [rows,setRows]=useState<any[]>([]); const [query,setQuery]=useState(''); const [editing,setEditing]=useState<any>(null); const [notes,setNotes]=useState(''); const load=()=>request<any[]>(`/admin/clients${query?`?q=${encodeURIComponent(query)}`:''}`).then(setRows).catch(e=>setError(e.message))
  useEffect(()=>{const id=setTimeout(load,180);return()=>clearTimeout(id)},[query])
  const save=async()=>{try{await patch(`/admin/clients/${editing.id}`,{notes});setEditing(null);load()}catch(e:any){setError(e.message)}}
  return <><PageHeader overline="ИСТОРИЯ ГОСТЕЙ" title="Клиенты"><div className="client-count"><UserRound size={16}/>{rows.length} клиентов</div></PageHeader><div className="client-search"><UserRound size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по имени или номеру телефона"/><span>Поиск по базе</span></div><div className="admin-panel table-panel">{rows.length?<div className="appointment-list">{rows.map(c=><div className="client-row" key={c.id}><div className="client-avatar">{c.name.slice(0,1).toUpperCase()}</div><div className="appointment-client"><strong>{c.name}</strong><small>{c.phone}</small></div><div className="client-history-stats"><span><b>{c.visits}</b> визитов</span><span><b>{c.cancellations}</b> отмен</span><span><b>{c.no_shows}</b> неявок</span></div><button className="button button-soft" onClick={()=>{setEditing(c);setNotes(c.notes||'')}}>Карточка <ArrowUpRight size={14}/></button></div>)}</div>:<div className="admin-empty"><UserRound size={22}/><strong>Клиентов пока нет</strong><p>Клиентская карточка создаётся автоматически при первой записи.</p></div>}</div>{editing&&<div className="modal-backdrop"><div className="small-modal"><button className="modal-close" onClick={()=>setEditing(null)}><X/></button><span className="section-kicker">КАРТОЧКА КЛИЕНТА · #{editing.id}</span><h2>{editing.name}</h2><p className="client-modal-phone">{editing.phone}</p><div className="client-modal-stats"><span>{editing.visits} завершённых визитов</span><span>{editing.cancellations} отмен</span><span>{editing.no_shows} неявок</span></div><span className="section-kicker">ИСТОРИЯ ПОСЕЩЕНИЙ</span><div className="client-visit-list">{editing.appointments.slice(0,6).map((a:Appointment)=><div key={a.id}><span>{dateLabel(a.starts_at)} · {timeLabel(a.starts_at)}</span><strong>{a.service_name}</strong><small>{a.status}</small></div>)}</div><label className="field-label">ЗАМЕТКИ МАСТЕРА<textarea rows={4} value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className="button button-dark" onClick={save}>Сохранить заметки <Check size={15}/></button></div></div>}</>
}

function ServicesAdmin({ setError }: { setError:(s:string)=>void }) {
  const [rows,setRows]=useState<Service[]>([]);const [editing,setEditing]=useState<Service|null>(null);const [modalOpen,setModalOpen]=useState(false);const [name,setName]=useState('');const [price,setPrice]=useState('');const [description,setDescription]=useState('');const [visible,setVisible]=useState(true);const [priceDemo,setPriceDemo]=useState(false);const [serviceFile,setServiceFile]=useState<File|null>(null)
  const load=()=>request<Service[]>('/admin/services').then(setRows).catch(e=>setError(e.message));useEffect(()=>{load()},[])
  const start=(s?:Service)=>{setEditing(s||null);setName(s?.name||'');setPrice(String(s?.price_kgs??''));setDescription(s?.description||'');setVisible(s?.is_visible??true);setPriceDemo(s?.price_is_demo??false);setServiceFile(null);setModalOpen(true)}
  const save=async(e:FormEvent)=>{e.preventDefault();const body={name,price_kgs:Number(price),description,is_visible:visible,price_is_demo:priceDemo};try{const saved=editing?await patch<Service>(`/admin/services/${editing.id}`,body):await post<Service>('/admin/services',body);if(serviceFile){const data=new FormData();data.append('file',serviceFile);await request(`/admin/services/${saved.id}/image`,{method:'POST',body:data})}setModalOpen(false);setEditing(null);load()}catch(e:any){setError(e.message)}}
  const del=async(s:Service)=>{if(!confirm(`Удалить услугу «${s.name}»? История записей сохранится.`))return;try{await remove(`/admin/services/${s.id}`);load()}catch(e:any){setError(e.message)}}
  return <><PageHeader overline="КАТАЛОГ И ЦЕНЫ" title="Услуги"><button className="button button-dark" onClick={()=>start()}><Plus size={15}/> Добавить услугу</button></PageHeader><p className="admin-helper"><Clock3 size={15}/> Один слот записи занимает 30 минут. Продолжительность каждой услуги отдельно не настраивается.</p><div className="admin-panel services-table">{rows.map((s,i)=><div className={`service-admin-row ${!s.is_visible?'is-hidden':''}`} key={s.id}><span className="service-admin-number">0{i+1}</span><div className="appointment-client"><strong>{s.name}</strong><small>{s.description||'Без описания'}</small></div><strong className="appointment-price">{money(s.price_kgs)}</strong>{s.price_is_demo&&<span className="status-pill sand">Демо</span>}<span className={`status-pill ${s.is_visible?'green':'muted'}`}>{s.is_visible?'На сайте':'Скрыта'}</span><button className="button button-soft" onClick={()=>start(s)}>Изменить</button><button className="icon-action danger" aria-label="Удалить" onClick={()=>del(s)}><Trash2 size={15}/></button></div>)}</div>{modalOpen&&<div className="modal-backdrop"><div className="small-modal"><button className="modal-close" onClick={()=>setModalOpen(false)}><X/></button><span className="section-kicker">{editing?'ИЗМЕНИТЬ УСЛУГУ':'НОВАЯ УСЛУГА'}</span><h2>{editing?'Обновить':'Добавить'}<br/><em>услугу.</em></h2><form className="booking-form" onSubmit={save}><label className="field-label">НАЗВАНИЕ<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={120}/></label><label className="field-label">ЦЕНА · KGS<input type="number" min="0" step="1" value={price} onChange={e=>setPrice(e.target.value)} required/></label><label className="field-label">ОПИСАНИЕ<textarea rows={3} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label><label className="field-label">ФОТО УСЛУГИ<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setServiceFile(e.target.files?.[0]||null)}/></label>{editing?.image_url&&<img className="service-edit-preview" src={editing.image_url} alt="Текущее фото услуги"/>}<label className="toggle-line"><span>Показывать на сайте</span><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)}/></label><label className="toggle-line"><span>Цена демонстрационная</span><input type="checkbox" checked={priceDemo} onChange={e=>setPriceDemo(e.target.checked)}/></label><button className="button button-dark">Сохранить услугу <Check size={15}/></button></form></div></div>}</>
}

function PortfolioAdmin({setError}:{setError:(s:string)=>void}) {
  const [rows,setRows]=useState<any[]>([]);const [file,setFile]=useState<File|null>(null);const [caption,setCaption]=useState('');const [busy,setBusy]=useState(false);const load=()=>request<any[]>('/portfolio').then(setRows).catch(e=>setError(e.message));useEffect(()=>{load()},[])
  const upload=async(e:FormEvent)=>{e.preventDefault();if(!file)return;const data=new FormData();data.append('file',file);data.append('caption',caption);setBusy(true);try{await request('/admin/portfolio',{method:'POST',body:data});setFile(null);setCaption('');const input=document.getElementById('portfolio-file') as HTMLInputElement|null;if(input)input.value='';load()}catch(e:any){setError(e.message)}finally{setBusy(false)}}
  const del=async(id:number)=>{try{await remove(`/admin/portfolio/${id}`);load()}catch(e:any){setError(e.message)}}
  return <><PageHeader overline="ФОТОГРАФИИ РАБОТ" title="Портфолио"/><form className="upload-card" onSubmit={upload}><span className="section-kicker">ОБНОВИТЬ ГАЛЕРЕЮ</span><div className="upload-fields"><label className="file-picker"><Plus size={18}/><span>{file?.name||'Выбрать фотографию'}</span><small>JPG, PNG или WebP · до 6 МБ</small><input id="portfolio-file" type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setFile(e.target.files?.[0]||null)}/></label><label className="field-label">ПОДПИСЬ<input value={caption} onChange={e=>setCaption(e.target.value)} maxLength={250} placeholder="Например: Классический fade"/></label><button className="button button-dark" disabled={!file||busy}>{busy?'Загрузка…':'Загрузить фото'} <ArrowUpRight size={15}/></button></div></form><div className="portfolio-admin-grid">{rows.map(item=><article className="portfolio-admin-item" key={item.id}><img src={item.image_url} alt={item.caption}/><div><strong>{item.caption||'Работа без подписи'}</strong><button className="icon-action danger" onClick={()=>del(item.id)} aria-label="Удалить фото"><Trash2 size={15}/></button></div></article>)}</div>{!rows.length&&<div className="admin-empty"><Sparkles size={22}/><strong>Галерея пока пуста</strong><p>Загрузите первые фотографии работ мастера.</p></div>}</>
}

function ReviewsAdmin({setError}:{setError:(s:string)=>void}) {
  const [rows,setRows]=useState<any[]>([]);const load=()=>request<any[]>('/admin/reviews').then(setRows).catch(e=>setError(e.message));useEffect(()=>{load()},[])
  const moderate=async(id:number,status:string)=>{try{await patch(`/admin/reviews/${id}?moderation_status=${status}`,{});load()}catch(e:any){setError(e.message)}}
  return <><PageHeader overline="МОДЕРАЦИЯ" title="Отзывы"/><div className="review-admin-list">{rows.map(r=><article className="review-admin-card" key={r.id}><div className="review-admin-top"><span className={`status-pill ${r.moderation_status==='approved'?'green':r.moderation_status==='rejected'?'muted':'sand'}`}>{r.moderation_status==='approved'?'Опубликован':r.moderation_status==='rejected'?'Отклонён':'На проверке'}</span><span className="stars">{Array.from({length:r.rating},(_,i)=><Star size={13} fill="currentColor" key={i}/>)}</span><small>{dateLabel(r.created_at)}</small></div><p>“{r.text}”</p><strong>{r.author_name}</strong><div className="review-actions">{r.moderation_status!=='approved'&&<button className="button button-dark" onClick={()=>moderate(r.id,'approved')}><Check size={14}/> Одобрить</button>}{r.moderation_status!=='rejected'&&<button className="button button-soft" onClick={()=>moderate(r.id,'rejected')}>Отклонить</button>}{r.moderation_status!=='pending'&&<button className="button button-soft" onClick={()=>moderate(r.id,'pending')}>Вернуть в очередь</button>}</div></article>)}</div>{!rows.length&&<div className="admin-empty"><Star size={22}/><strong>Новых отзывов нет</strong><p>Отзывы посетителей появятся здесь после отправки.</p></div>}</>
}

function ScheduleAdmin({setError}:{setError:(s:string)=>void}) {
  const [hours,setHours]=useState<any[]>(Array.from({length:7},(_,weekday)=>({weekday,opens_at:'',closes_at:''})));const [breaks,setBreaks]=useState<any[]>([]);const [exceptions,setExceptions]=useState<any[]>([]);const [exceptionDate,setExceptionDate]=useState('');const [loading,setLoading]=useState(false);const [saved,setSaved]=useState(false)
  useEffect(()=>{request<any>('/admin/schedule').then(d=>{if(d.hours.length)setHours(Array.from({length:7},(_,weekday)=>d.hours.find((h:any)=>h.weekday===weekday)||{weekday,opens_at:'',closes_at:''}));setBreaks(d.breaks.map((b:any)=>({...b,starts_at:b.starts_at.slice(0,5),ends_at:b.ends_at.slice(0,5)})));setExceptions(d.exceptions.map((x:any)=>({...x,opens_at:x.opens_at?.slice(0,5)||null,closes_at:x.closes_at?.slice(0,5)||null,starts_at:x.starts_at?.slice(0,5)||null,ends_at:x.ends_at?.slice(0,5)||null})))}).catch(e=>setError(e.message))},[])
  const changeHour=(index:number,key:string,value:string)=>setHours(prev=>prev.map((h,i)=>i===index?{...h,[key]:value||null}:h))
  const addBreak=()=>setBreaks(prev=>[...prev,{weekday:0,starts_at:'13:00',ends_at:'14:00'}])
  const addException=()=>{if(exceptionDate)setExceptions(prev=>[...prev,{exception_date:exceptionDate,is_closed:true,opens_at:null,closes_at:null,starts_at:null,ends_at:null,note:''}]);setExceptionDate('')}
  const save=async()=>{setLoading(true);setSaved(false);try{await put('/admin/schedule',{hours,breaks,exceptions});setSaved(true);setTimeout(()=>setSaved(false),3000)}catch(e:any){setError(e.message)}finally{setLoading(false)}}
  return <><PageHeader overline="РАБОЧИЙ ГРАФИК" title="Расписание"><button className="button button-dark" onClick={save} disabled={loading}>{loading?'Сохраняем…':saved?'Сохранено':'Сохранить расписание'} <Check size={15}/></button></PageHeader><div className="schedule-note"><Clock3 size={16}/><span>Все записи резервируют единый слот длительностью <strong>30 минут</strong>. Часовой пояс: <strong>Asia/Bishkek (UTC+6)</strong>.</span></div><div className="admin-panel schedule-panel"><div className="panel-head"><div><span className="section-kicker">ЕЖЕНЕДЕЛЬНО</span><h2>Рабочие дни и часы</h2></div></div>{hours.map((h,i)=><div className="hours-row" key={i}><label><input type="checkbox" checked={!!h.opens_at} onChange={e=>{if(e.target.checked)changeHour(i,'opens_at','09:00');else{changeHour(i,'opens_at','');changeHour(i,'closes_at','')}}}/><span>{weekdays[i]}</span></label>{h.opens_at?<div className="hours-time"><input type="time" value={h.opens_at||''} onChange={e=>changeHour(i,'opens_at',e.target.value)}/><span>—</span><input type="time" value={h.closes_at||''} onChange={e=>changeHour(i,'closes_at',e.target.value)}/></div>:<span className="day-off">Выходной</span>}</div>)}<div className="breaks-block"><div className="breaks-head"><strong>Перерывы</strong><button className="text-link" onClick={addBreak}><Plus size={14}/> Добавить</button></div>{breaks.map((b,i)=><div className="break-row" key={i}><select value={b.weekday} onChange={e=>setBreaks(prev=>prev.map((x,n)=>n===i?{...x,weekday:+e.target.value}:x))}>{weekdays.map((d,n)=><option key={d} value={n}>{d}</option>)}</select><input type="time" value={b.starts_at} onChange={e=>setBreaks(prev=>prev.map((x,n)=>n===i?{...x,starts_at:e.target.value}:x))}/><span>—</span><input type="time" value={b.ends_at} onChange={e=>setBreaks(prev=>prev.map((x,n)=>n===i?{...x,ends_at:e.target.value}:x))}/><button className="icon-action danger" onClick={()=>setBreaks(prev=>prev.filter((_,n)=>n!==i))}><Trash2 size={15}/></button></div>)}</div></div><div className="admin-panel exceptions-panel"><div className="panel-head"><div><span className="section-kicker">ОСОБЫЕ ДАТЫ</span><h2>Выходные и исключения</h2></div></div><div className="exception-add"><input type="date" min={dateInput()} value={exceptionDate} onChange={e=>setExceptionDate(e.target.value)}/><button className="button button-soft" onClick={addException} disabled={!exceptionDate}><Plus size={14}/> Добавить дату</button></div>{exceptions.length?exceptions.map((x,i)=><div className="exception-row" key={i}><CalendarDays size={15}/><strong>{dateLabel(x.exception_date)}</strong><select value={String(x.is_closed)} onChange={e=>setExceptions(prev=>prev.map((v,n)=>n===i?{...v,is_closed:e.target.value==='true'}:v))}><option value="true">Выходной</option><option value="false">Особое расписание</option></select>{!x.is_closed&&<><input type="time" value={x.opens_at||''} onChange={e=>setExceptions(prev=>prev.map((v,n)=>n===i?{...v,opens_at:e.target.value}:v))}/><span>—</span><input type="time" value={x.closes_at||''} onChange={e=>setExceptions(prev=>prev.map((v,n)=>n===i?{...v,closes_at:e.target.value}:v))}/></>}<input className="exception-note" value={x.note} placeholder="Примечание" onChange={e=>setExceptions(prev=>prev.map((v,n)=>n===i?{...v,note:e.target.value}:v))}/><button className="icon-action danger" onClick={()=>setExceptions(prev=>prev.filter((_,n)=>n!==i))}><Trash2 size={15}/></button></div>):<p className="no-exceptions">Исключений не добавлено.</p>}</div></>
}

function CancellationPage() {
  const {token=''}=useParams();const [row,setRow]=useState<any>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [done,setDone]=useState(false)
  useEffect(()=>{request(`/cancellations/${token}`).then(setRow).catch(e=>setError(e.message)).finally(()=>setLoading(false))},[token])
  const cancel=async()=>{try{const result=await post<any>(`/cancellations/${token}`,{});setRow(result.appointment);setDone(true)}catch(e:any){setError(e.message)}}
  return <div className="cancel-page"><a href="/" className="cancel-brand"><Wordmark/></a><div className="cancel-card">{loading?<div className="admin-empty"><span className="loader"/></div>:error?<><span className="section-kicker">УПРАВЛЕНИЕ ЗАПИСЬЮ</span><h1>Ссылка<br/><em>недоступна.</em></h1><p>{error}</p><a className="button button-dark" href="/">На главную <ArrowRight size={15}/></a></>:<><span className="section-kicker">{done||row.status==='Отменено'?'ЗАПИСЬ ОТМЕНЕНА':'ВАША ЗАПИСЬ'}</span><h1>{done||row.status==='Отменено'?<>До встречи<br/><em>в другой раз.</em></>:<>Запись<br/><em>в FATIH.</em></>}</h1><div className="cancel-details"><div><small>УСЛУГА</small><strong>{row.service_name}</strong></div><div><small>ДАТА И ВРЕМЯ</small><strong>{dateLabel(row.starts_at,{weekday:'long'})}, {timeLabel(row.starts_at)}</strong></div><div><small>СТАТУС</small><strong>{row.status}</strong></div></div>{row.status!=='Отменено'&&!done?<><p>Вы можете отменить эту запись. Освободившееся время снова станет доступным.</p><button className="button button-dark button-large" onClick={cancel}><X size={16}/> Отменить запись</button></>:<a className="button button-outline" href="/">Вернуться на сайт <ArrowRight size={15}/></a>}</>}</div><span className="cancel-footer">© {new Date().getFullYear()} FATIH BARBER CO.</span></div>
}

function Root() { return <Routes><Route path="/cancel/:token" element={<CancellationPage/>}/><Route path="*" element={<App/>}/></Routes> }
createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><Root/></BrowserRouter></React.StrictMode>)

