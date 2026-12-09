import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FaceAvatar, isUsablePhoto } from './Ui';
import { formatWardLabel, formatWardNumber } from '../wardFormat';
import { normalizeHighlightCards, displayHighlightCard, publicMediaUrl } from '../utils/portalDefaults';

function onHomeWork(item, dashOrder = []) {
  const v = item?.showOnDashboard ?? item?.show_on_dashboard;
  if (v === true || v === 1 || v === '1' || v === 'true') return true;
  if (v && typeof v === 'object' && (v.data?.[0] === 1 || v[0] === 1)) return true;
  if (Array.isArray(dashOrder) && dashOrder.map(String).includes(String(item?.id))) return true;
  return Boolean(item?.isDemo);
}

export default function NagarsevakShowcase({
  nagarsevaks = [],
  ward = null,
  language = 'en',
  onOpenCommunity = null,
  onOpenGallery = null,
  showGallery = true,
  minimalWork = false,
  minimalCount = 2,
  portalGallery = null,
  portalConfig = null,
}) {
  const isMr = language === 'mr';
  const list = useMemo(() => Array.isArray(nagarsevaks) ? nagarsevaks.filter(Boolean) : [], [nagarsevaks]);

  // Selected Nagarsevak if multiple are present in the ward
  const [selectedId, setSelectedId] = useState(list[0]?.id || null);

  useEffect(() => {
    if (list.length && (!selectedId || !list.some(n => String(n.id) === String(selectedId)))) {
      setSelectedId(list[0].id);
    }
  }, [list, selectedId]);

  const current = useMemo(() => {
    return list.find(n => String(n.id) === String(selectedId)) || list[0] || null;
  }, [list, selectedId]);

  // Gallery category filter
  const [activeFilter, setActiveFilter] = useState('ALL');

  // Lightbox modal state (index of image in filtered list, or null)
  const [lightboxIndex, setLightboxIndex] = useState(null);

  // Gallery items for this Nagarsevak (uses portalGallery if passed, else custom or demo gallery)
  const galleryItems = useMemo(() => {
    let raw;
    if (Array.isArray(portalGallery)) raw = portalGallery;
    else if (Array.isArray(current?.gallery) && current.gallery.length > 0) raw = current.gallery;
    else raw = [];

    let base = raw.map(item => ({
      ...item,
      id: item.id || `work-${Math.random()}`,
      orderIndex: Number.isFinite(Number(item.orderIndex ?? item.order_index)) ? Number(item.orderIndex ?? item.order_index) : 999,
      type: item.type || item.mediaType || (item.videoUrl ? 'video' : 'image'),
      url: item.url || item.mediaUrl || (item.videoUrl ? '/gallery-media/road-construction.svg' : '/gallery-media/water-pipeline.svg'),
      videoUrl: item.videoUrl || null,
      duration: item.duration || '02:00',
      title: isMr && item.titleMr ? item.titleMr : (item.title || item.titleMr || 'विकास काम'),
      titleEn: item.title || item.titleEn || 'Civic Development Work',
      category: item.category || 'DEVELOPMENT',
      categoryLabel: isMr && item.categoryLabelMr ? item.categoryLabelMr : (item.categoryLabel || item.categoryLabelEn || item.category || 'विकास कामे'),
      categoryLabelEn: item.categoryLabel || item.categoryLabelEn || item.category || 'Development',
      dateFormatted: isMr && item.dateFormattedMr ? item.dateFormattedMr : (item.dateFormatted || item.date || ''),
      dateFormattedEn: item.dateFormatted || item.dateFormattedEn || item.date || '',
      badge: item.badge || (item.type === 'video' || item.videoUrl ? 'व्हिडीओ · VIDEO' : 'काम पूर्ण · COMPLETED'),
      description: isMr && item.descriptionMr ? item.descriptionMr : (item.description || item.descriptionMr || ''),
      descriptionEn: item.description || item.descriptionEn || item.descriptionMr || '',
      location: item.location || (ward?.wardNumber ? formatWardNumber(ward.wardNumber, isMr ? 'mr' : 'en') : ''),
    }));

    if (!Array.isArray(portalGallery)) {
      base.sort((a, b) => a.orderIndex - b.orderIndex);
    }
    return base;
  }, [current, isMr, ward, portalGallery]);

  // Filtered gallery items
  const filteredGallery = useMemo(() => {
    if (activeFilter === 'ALL') return galleryItems;
    if (activeFilter === 'VIDEOS') return galleryItems.filter(item => item.type === 'video' || !!item.videoUrl || (item.category || '').toUpperCase() === 'VIDEOS');
    return galleryItems.filter(item => (item.category || '').toUpperCase() === activeFilter);
  }, [galleryItems, activeFilter]);

  const handleKeyDown = useCallback((e) => {
    if (lightboxIndex === null) return;
    if (e.key === 'Escape') setLightboxIndex(null);
    if (e.key === 'ArrowRight') setLightboxIndex((prev) => (prev + 1) % filteredGallery.length);
    if (e.key === 'ArrowLeft') setLightboxIndex((prev) => (prev - 1 + filteredGallery.length) % filteredGallery.length);
  }, [lightboxIndex, filteredGallery.length]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!current) {
    return (
      <section className="user-panel-card nagar-spotlight-card nagar-spotlight-empty">
        <div className="nagar-empty-box">
          <div className="nagar-empty-icon">🏛️</div>
          <h3>{isMr ? 'तुमच्या वॉर्डची माहिती लवकरच दिसेल' : 'Ward Representative Showcase'}</h3>
          <p>{isMr ? 'या वॉर्डसाठी नगरसेवक प्रोफाइल लवकरच सक्रिय केले जाईल. वॉर्ड सेवा आणि तक्रार नोंदणी सुरू आहे.' : 'Nagarsevak profile for your ward will be activated shortly. Community and complaint services remain active.'}</p>
        </div>
      </section>
    );
  }

  // Prepared data fields
  const rawName = current.name || '';
  const name = current.isDemo
    ? (isMr ? 'आपले नगरसेवक' : 'Your Nagarsevak')
    : (rawName || (isMr ? 'माननीय नगरसेवक' : 'Ward Nagarsevak'));
  const rawPhoto = (typeof current.photo === 'string' && current.photo.trim()) ? current.photo : '';
  const photo = isUsablePhoto(rawPhoto) && !String(rawPhoto).startsWith('data:') ? rawPhoto : '';
  const partyName = current.partyName || '';
  const wardSeat = current.wardSeat
    ? `${isMr ? 'प्रभाग' : 'Ward'} ${current.wardSeat}`
    : (ward?.wardNumber ? formatWardNumber(ward.wardNumber, isMr ? 'mr' : 'en') : '');
  const wardName = ward?.name ? ward.name : '';
  const officialAddress = current.officialAddress || '';
  const officeTimings = current.officeTimings || '';
  const bio = current.bio || '';
  const mobile = current.mobile || '';
  const whatsappNum = current.whatsapp || mobile;
  const email = current.email || '';

  // WhatsApp click link
  const waText = encodeURIComponent(
    isMr
      ? `नमस्कार नगरसेवक ${name} जी, मी ${formatWardNumber(ward?.wardNumber, 'mr') || 'वॉर्ड'} चा रहिवासी असून एका वॉर्ड कामासंदर्भात संपर्क करत आहे.`
      : `Hello Corporator ${name} ji, I am a resident of ${formatWardNumber(ward?.wardNumber) || 'this ward'} contacting regarding ward development.`
  );
  const waUrl = whatsappNum ? `https://wa.me/91${whatsappNum.replace(/\D/g, '')}?text=${waText}` : '#';

  // Google Maps directions link
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${officialAddress} ${wardName}`)}`;

  // Active Lightbox Item
  const activeLightboxItem = lightboxIndex !== null ? filteredGallery[lightboxIndex] : null;
  const impactItems = normalizeHighlightCards(
    (Array.isArray(current.achievements) && current.achievements.length)
      ? current.achievements
      : portalConfig?.meta?.achievements
  );

  return (
    <>
      <section className="user-panel-card nagar-spotlight-card">
        {/* Candidate / Multi-Nagarsevak Selector Tabs if more than 1 */}
        {list.length > 1 && (
          <div className="nagar-multi-selector">
            <span className="nagar-multi-kicker">{isMr ? 'प्रभागातील नगरसेवक निवडा:' : 'Select Representative:'}</span>
            <div className="nagar-multi-tabs">
              {list.map((n) => {
                const active = String(n.id) === String(selectedId);
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`nagar-multi-tab ${active ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedId(n.id);
                      setActiveFilter('ALL');
                    }}
                  >
                    <span className="nagar-tab-dot" />
                    <strong>{n.name}</strong>
                    {n.wardSeat && <small>({n.wardSeat})</small>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="nagar-spotlight-header">
          <div className="nagar-header-left">
            <span className="nagar-kicker-badge">
              {isMr ? 'निर्वाचित प्रभाग प्रतिनिधी' : 'ELECTED WARD REPRESENTATIVE'}
            </span>
            {ward ? (
              <span className="nagar-ward-name-badge">
                {formatWardLabel(ward, isMr ? 'प्रभाग' : 'Ward')}
              </span>
            ) : null}
          </div>
          <div className="nagar-header-right">
            {wardSeat ? <span className="nagar-seat-badge">{wardSeat}</span> : null}
            {partyName ? (
              <div className="nagar-party-badge" title={partyName}>
                <span className="nagar-party-dot" />
                <span className="nagar-party-name">{partyName}</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Profile Hero Section */}
        <div className="nagar-spotlight-body">
          {/* Left Column: Portrait Photo with Badge */}
          <div className="nagar-photo-column">
            <div className="nagar-photo-frame">
              <FaceAvatar name={name} photo={photo} className="nagar-portrait-avatar" />
              <span className="nagar-verified-badge" title={isMr ? 'प्रमाणित लोकप्रतिनिधी' : 'Verified Public Representative'}>
                ✓
              </span>
            </div>
          </div>

          {/* Right Column: Name, Bio, Actions */}
          <div className="nagar-info-column">
            <div className="nagar-titles">
              <h2 className="nagar-name">{name}</h2>
              <div className="nagar-designation-row">
                <span className="nagar-role-tag">{isMr ? 'नगरसेवक / नगरसेविका' : 'Municipal Corporator'}</span>
                {wardName ? (
                  <>
                    <span className="nagar-divider">·</span>
                    <span className="nagar-ward-ref">{wardName}</span>
                  </>
                ) : null}
              </div>
            </div>

            {/* Vision / Bio Quote Card */}
            {bio ? (
              <div className="nagar-bio-quote">
                <span className="nagar-quote-symbol">“</span>
                <p>{bio}</p>
              </div>
            ) : (
              <p className="nagar-default-lede">
                {isMr
                  ? 'प्रभागातील नागरिकांच्या तक्रारींचे निवारण आणि मूलभूत सोयी-सुविधांच्या विकासासाठी सदैव कटिबद्ध.'
                  : 'Dedicated to responsive citizen grievance resolution, ward infrastructure, and transparent public service.'}
              </p>
            )}

            {/* Office Address & Timings Strip */}
            {(officialAddress || officeTimings || email) && (
              <div className="nagar-office-strip">
                {officialAddress && (
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="nagar-office-pill" title={isMr ? 'नकाशावर पत्ता पहा' : 'Open address in Maps'}>
                    <span>📍</span>
                    <span>{officialAddress}</span>
                  </a>
                )}
                {officeTimings && (
                  <span className="nagar-office-pill is-static">
                    <span>🕒</span>
                    <span>{officeTimings}</span>
                  </span>
                )}
              </div>
            )}

            {/* Quick Citizen Outreach Action Bar */}
            <div className="nagar-action-bar">
              {mobile && (
                <a href={`tel:${mobile}`} className="nagar-action-btn nagar-btn-call" title={isMr ? 'थेट कॉल करा' : 'Call Directly'}>
                  <span className="nagar-btn-icon">📞</span>
                  <div className="nagar-btn-text">
                    <small>{isMr ? 'थेट संपर्क' : 'Call Now'}</small>
                    <strong>{mobile}</strong>
                  </div>
                </a>
              )}

              {whatsappNum && (
                <a href={waUrl} target="_blank" rel="noopener noreferrer" className="nagar-action-btn nagar-btn-whatsapp" title={isMr ? 'व्हॉट्सॲपवर मेसेज करा' : 'Chat on WhatsApp'}>
                  <span className="nagar-btn-icon">💬</span>
                  <div className="nagar-btn-text">
                    <small>{isMr ? 'थेट संवाद' : 'WhatsApp'}</small>
                    <strong>{whatsappNum}</strong>
                  </div>
                </a>
              )}

              <button
                type="button"
                onClick={() => (onOpenGallery ? onOpenGallery() : (window.location.href = '/gallery'))}
                className="nagar-action-btn nagar-btn-gallery"
                title={isMr ? 'प्रभाग विकास कामे पहा' : 'View Public Works'}
              >
                <div className="nagar-btn-text">
                  <small>{isMr ? 'विकास अहवाल' : 'Public Works'}</small>
                  <strong>{isMr ? 'विकास कामे' : 'View Work'}</strong>
                </div>
              </button>
            </div>
          </div>
        </div>

        {impactItems.length ? (
        <div className="nagar-impact-ribbon">
          <div className="nagar-impact-grid">
            {impactItems.map((item, idx) => {
              const view = displayHighlightCard(item, isMr);
              return (
              <div key={item.id || idx} className="nagar-impact-card nagar-impact-card-static">
                <span className="nagar-impact-icon">{view.icon || '◈'}</span>
                <div className="nagar-impact-content">
                  {view.stat ? <strong className="nagar-impact-metric">{view.stat}</strong> : null}
                  {view.title ? <span className={view.stat ? 'nagar-impact-label' : 'nagar-impact-metric'}>{view.title}</span> : null}
                  {view.line ? <small className="nagar-impact-desc">{view.line}</small> : null}
                </div>
              </div>
              );
            })}
          </div>
        </div>
        ) : null}
      </section>

      {/* Dedicated Nagarsevak Work & Development Photo Gallery ("1 Gallery") */}
      {showGallery && (
        <>
          {minimalWork ? (
            <section className="user-panel-card nagar-minimal-work-card">
              <div className="user-section-head">
                <div>
                  <span className="user-kicker">{isMr ? 'विकास कामे' : 'CIVIC WORKS'}</span>
                  <h2>{isMr ? 'प्रभाग विकास कामे' : 'Ward development works'}</h2>
                  <p>
                    {isMr
                      ? `${ward?.wardNumber ? formatWardNumber(ward.wardNumber, 'mr') : 'वॉर्ड'} मधील पूर्ण व चालू कामे`
                      : `Completed and ongoing projects in ${ward?.wardNumber ? formatWardNumber(ward.wardNumber) : 'your ward'}`}
                  </p>
                </div>
                <Link
                  to="/gallery"
                  className="user-text-btn nagar-view-all-link"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenGallery) onOpenGallery();
                  }}
                >
                  {isMr ? 'सर्व पहा →' : 'View all →'}
                </Link>
              </div>

              <div className="nagar-minimal-work-grid">
                {(Array.isArray(portalGallery) ? galleryItems : galleryItems.filter((i) => onHomeWork(i)))
                  .slice(0, minimalCount || 5)
                  .map((item, index) => {
                  const fullIndex = filteredGallery.findIndex(g => g.id === item.id);
                  const targetIdx = fullIndex !== -1 ? fullIndex : index;
                  return (
                    <div
                      key={item.id || index}
                      className="nagar-minimal-work-item"
                      onClick={() => setLightboxIndex(targetIdx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setLightboxIndex(targetIdx); }}
                      title={isMr ? 'मोठा फोटो किंवा व्हिडीओ पहा' : 'View full project'}
                    >
                    <div className="nagar-minimal-work-thumb">
                      <img src={item.url} alt={item.title} loading="lazy" />
                      {(item.type === 'video' || item.videoUrl) ? (
                        <span className="nagar-minimal-play-badge">▶ {item.duration || 'VIDEO'}</span>
                      ) : (
                        <span className="nagar-minimal-photo-badge">📷 {isMr ? 'छायाचित्र' : 'Photo'}</span>
                      )}
                      <div className="nagar-minimal-hover-lens">
                        <span>{(item.type === 'video' || item.videoUrl) ? '▶' : '⤢'}</span>
                      </div>
                    </div>
                    <div className="nagar-minimal-work-body">
                      <div className="nagar-minimal-meta">
                        <span className="nagar-minimal-date">🗓 {isMr ? (item.dateFormatted || item.date) : (item.dateFormattedEn || item.date)}</span>
                        {item.location && <span className="nagar-minimal-loc">📍 {item.location}</span>}
                      </div>
                      <h4 className="nagar-minimal-title">{isMr ? item.title : (item.titleEn || item.title)}</h4>
                    </div>
                  </div>
                );
              })}
              </div>
            </section>
          ) : (
            <section className="user-panel-card nagar-gallery-card">
              <div className="user-section-head">
          <div>
            <div className="nagar-gallery-badge-row">
              <span className="user-kicker">{isMr ? 'विकास अहवाल व कार्य गॅलरी' : 'WORK & DEVELOPMENT GALLERY'}</span>
              <span className="nagar-gallery-count-pill">{galleryItems.length} {isMr ? 'छायाचित्रे' : 'Photos'}</span>
            </div>
            <h2>{isMr ? 'प्रभाग विकास व उपक्रम गॅलरी' : 'Ward Development & Public Work Gallery'}</h2>
            <p>{isMr ? 'रस्ते, ड्रेनेज, पाणी पुरवठा, स्वच्छता, आरोग्य व सामाजिक विकास कामांचा सचित्र अहवाल' : 'Visual report of completed roads, drainage, water supply, health camps and civic initiatives'}</p>
          </div>
        </div>

        {/* Gallery Category Filter Tabs */}
        <div className="nagar-gallery-filters">
          {[
            { id: 'ALL', label: isMr ? 'सर्व उपक्रम' : 'All Works' },
            { id: 'VIDEOS', label: isMr ? 'व्हिडीओ' : 'Videos' },
            { id: 'LEADERSHIP', label: isMr ? 'लोकप्रतिनिधी' : 'Leadership' },
            { id: 'DEVELOPMENT', label: isMr ? 'विकास व रस्ते' : 'Infra & Roads' },
            { id: 'WATER', label: isMr ? 'पाणी व स्वच्छता' : 'Water & Sanitation' },
            { id: 'HEALTH', label: isMr ? 'आरोग्य शिबीर' : 'Health Camps' },
            { id: 'SOCIAL', label: isMr ? 'पर्यावरण व सामाजिक' : 'Social & Green' },
          ].map((cat) => {
            const active = activeFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`nagar-filter-pill ${active ? 'active' : ''}`}
                onClick={() => setActiveFilter(cat.id)}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Gallery Image Grid with Visual Effects */}
        {filteredGallery.length === 0 ? (
          <div className="nagar-gallery-empty">
            <span className="nagar-empty-icon">🖼️</span>
            <p>{isMr ? 'या प्रकारामध्ये सध्या कोणतीही छायाचित्रे उपलब्ध नाहीत.' : 'No photos found in this category.'}</p>
          </div>
        ) : (
          <div className="nagar-gallery-grid">
            {filteredGallery.map((item, index) => {
              const catClass = (item.category || '').toLowerCase();
              return (
                <div
                  key={item.id || index}
                  className="nagar-gallery-item"
                  onClick={() => setLightboxIndex(index)}
                  tabIndex={0}
                  role="button"
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setLightboxIndex(index); }}
                  title={isMr ? 'मोठा फोटो पहा' : 'Click to view full photo'}
                >
                  <div className="nagar-gallery-img-wrapper">
                    <img src={item.url} alt={item.title} className="nagar-gallery-img" loading="lazy" />
                    {(item.type === 'video' || item.videoUrl) && (
                      <div className="nagar-gallery-video-play-btn" aria-label="Play video">
                        <span className="nagar-play-icon">▶</span>
                      </div>
                    )}
                    <div className="nagar-gallery-hover-overlay">
                      <span className="nagar-zoom-btn">{(item.type === 'video' || item.videoUrl) ? '▶' : '⤢'}</span>
                      <span className="nagar-hover-text">{(item.type === 'video' || item.videoUrl) ? (isMr ? 'व्हिडीओ पहा' : 'Play Video') : (isMr ? 'फोटो पहा' : 'View Photo')}</span>
                    </div>

                    {/* Corner Tag / Badge */}
                    <div className="nagar-gallery-top-tags">
                      <span className={`nagar-cat-chip cat-${catClass}`}>
                        {(item.type === 'video' || item.videoUrl) ? '🎬 ' : ''}
                        {isMr ? (item.categoryLabel || item.category) : (item.categoryLabelEn || item.category)}
                      </span>
                      {item.duration && <span className="nagar-duration-chip">⏱️ {item.duration}</span>}
                      {item.badge && <span className="nagar-badge-chip">{item.badge}</span>}
                    </div>
                  </div>

                  <div className="nagar-gallery-caption">
                    <div className="nagar-caption-meta">
                      <span className="nagar-date-tag">🗓 {isMr ? (item.dateFormatted || item.date) : (item.dateFormattedEn || item.date)}</span>
                      {item.location && <span className="nagar-location-tag">📍 {item.location}</span>}
                    </div>
                    <h3 className="nagar-caption-title">{isMr ? item.title : (item.titleEn || item.title)}</h3>
                    {item.description && <p className="nagar-caption-desc">{item.description}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* High-Resolution Interactive Lightbox Modal */}
      {activeLightboxItem && (
        <div
          className="nagar-lightbox-backdrop"
          onClick={() => setLightboxIndex(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="nagar-lightbox-content"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Toolbar */}
            <div className="nagar-lightbox-topbar">
              <div className="nagar-lightbox-tag-group">
                <span className="nagar-cat-chip">
                  {isMr ? (activeLightboxItem.categoryLabel || activeLightboxItem.category) : (activeLightboxItem.categoryLabelEn || activeLightboxItem.category)}
                </span>
                {activeLightboxItem.badge && (
                  <span className="nagar-badge-chip">{activeLightboxItem.badge}</span>
                )}
              </div>

              <div className="nagar-lightbox-actions">
                <span className="nagar-lightbox-counter">
                  {lightboxIndex + 1} / {filteredGallery.length}
                </span>
                <button
                  type="button"
                  className="nagar-lightbox-close"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Main Image Stage */}
            <div className="nagar-lightbox-stage">
              <button
                type="button"
                className="nagar-lightbox-nav prev"
                onClick={() => setLightboxIndex((prev) => (prev - 1 + filteredGallery.length) % filteredGallery.length)}
                aria-label="Previous"
              >
                ‹
              </button>

              <div className="nagar-lightbox-img-frame">
                {(activeLightboxItem.type === 'video' || activeLightboxItem.videoUrl) ? (
                  <video
                    src={publicMediaUrl(activeLightboxItem.videoUrl)}
                    poster={activeLightboxItem.url}
                    controls
                    autoPlay
                    playsInline
                    className="nagar-lightbox-full-img nagar-lightbox-video-player"
                  >
                    Your browser does not support HTML5 video playback.
                  </video>
                ) : (
                  <img
                    src={activeLightboxItem.url}
                    alt={activeLightboxItem.title}
                    className="nagar-lightbox-full-img"
                  />
                )}
              </div>

              <button
                type="button"
                className="nagar-lightbox-nav next"
                onClick={() => setLightboxIndex((prev) => (prev + 1) % filteredGallery.length)}
                aria-label="Next"
              >
                ›
              </button>
            </div>

            {/* Bottom Caption & Share Bar */}
            <div className="nagar-lightbox-bottombar">
              <div className="nagar-lightbox-caption-text">
                <div className="nagar-lightbox-meta-row">
                  <span className="nagar-date-tag">🗓 {isMr ? (activeLightboxItem.dateFormatted || activeLightboxItem.date) : (activeLightboxItem.dateFormattedEn || activeLightboxItem.date)}</span>
                  {activeLightboxItem.location && <span className="nagar-location-tag">📍 {activeLightboxItem.location}</span>}
                </div>
                <h3>{isMr ? activeLightboxItem.title : (activeLightboxItem.titleEn || activeLightboxItem.title)}</h3>
                {activeLightboxItem.description && <p>{activeLightboxItem.description}</p>}
              </div>

              <div className="nagar-lightbox-share">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `${activeLightboxItem.title} - प्रभाग क्रमांक ३\n${activeLightboxItem.description}\nतपशील पहा: ${window.location.origin}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nagar-share-wa-btn"
                >
                  <span>💬</span> {isMr ? 'व्हॉट्सॲपवर शेअर करा' : 'Share on WhatsApp'}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )}
  </>
);
}
