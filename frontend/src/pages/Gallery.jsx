import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { api, getUser } from '../services/api';
import { Loading } from '../components/Ui';
import { isCampaignStockUrl, publicMediaUrl, resolveCitizenHeroUrl } from '../utils/portalDefaults';
import { citizenPortalQuery, getSavedPanelId, selectPanelWorks } from '../utils/panelChoice';
import { formatWardNumber } from '../wardFormat';

let _galleryCache = null;

export default function Gallery() {
  const user = getUser();
  const mr = (localStorage.getItem('ward_language') || 'en') === 'mr';
  const language = mr ? 'mr' : 'en';
  const isMr = language === 'mr';

  const [snapshot, setSnapshot] = useState(() => _galleryCache?.snapshot ?? null);
  const [team, setTeam] = useState(() => _galleryCache?.team ?? null);
  const [portalConfig, setPortalConfig] = useState(() => _galleryCache?.portalConfig ?? null);
  const [portalGallery, setPortalGallery] = useState(() => _galleryCache?.portalGallery ?? null);
  const [loading, setLoading] = useState(() => !_galleryCache);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState(null);

  useEffect(() => {
    let live = true;
    const loadAll = () => {
      const wardId = user?.wardId || null;
      const q = citizenPortalQuery(wardId);
      Promise.allSettled([
        api.myWard(),
        api.wardTeam(),
        api.portalConfig(q),
        api.galleryItems({ status: 'PUBLISHED', ...q })
      ])
        .then(([w, t, pc, pg]) => {
          if (!live) return;
          const nextSnapshot = w.status === 'fulfilled' ? (w.value?.data || null) : null;
          const nextTeam = t.status === 'fulfilled' ? (t.value?.data || null) : null;
          const pcData = pc.status === 'fulfilled' ? (pc.value?.data || null) : null;
          const nextConfig = pcData?.config || (pcData && !pcData.nagarsevaks ? pcData : null);
          const nextGallery = pg.status === 'fulfilled' && Array.isArray(pg.value?.data) ? pg.value.data : [];
          if (nextSnapshot) setSnapshot(nextSnapshot);
          if (nextTeam) setTeam(nextTeam);
          if (nextConfig) {
            setPortalConfig(nextConfig);
            const gb = nextConfig.galleryBannerUrl || nextConfig.meta?.galleryBannerUrl;
            if (gb) {
              try {
                if (!String(gb).startsWith('data:') || String(gb).length < 500000) {
                  localStorage.setItem(`ward_gallery_banner_${wardId || ''}_${q.nagarsevakId || ''}`, gb);
                }
              } catch { /* ignore */ }
            }
          }
          setPortalGallery(nextGallery);
          _galleryCache = {
            snapshot: nextSnapshot || snapshot,
            team: nextTeam || team,
            portalConfig: nextConfig || portalConfig,
            portalGallery: nextGallery
          };
        })
        .catch(() => {
          if (live) setPortalGallery((prev) => prev || []);
        })
        .finally(() => {
          if (live) setLoading(false);
        });
    };

    loadAll();
    const watchdog = setTimeout(() => { if (live) setLoading(false); }, 8000);
    const onPortalUpdate = () => { _galleryCache = null; setLoading(true); loadAll(); };
    const onStorage = (e) => { if (e.key === 'ward_portal_updated') onPortalUpdate(); };
    window.addEventListener('ward:portal-updated', onPortalUpdate);
    window.addEventListener('storage', onStorage);
    return () => {
      live = false;
      clearTimeout(watchdog);
      window.removeEventListener('ward:portal-updated', onPortalUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const ward = snapshot?.ward || team?.ward || user?.ward || null;

  const galleryItems = useMemo(() => {
    const panelId = getSavedPanelId(user?.wardId);
    const raw = selectPanelWorks(Array.isArray(portalGallery) ? portalGallery : [], panelId);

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

    base.sort((a, b) => a.orderIndex - b.orderIndex);
    return base;
  }, [isMr, ward, portalGallery]);

  const categoryCounts = useMemo(() => {
    const counts = { ALL: galleryItems.length, PHOTOS: 0, VIDEOS: 0 };
    for (const item of galleryItems) {
      const isVid = item.type === 'video' || !!item.videoUrl || (item.category || '').toUpperCase() === 'VIDEOS';
      if (isVid) counts.VIDEOS += 1;
      else counts.PHOTOS += 1;
      const cat = (item.category || '').toUpperCase();
      if (cat && cat !== 'VIDEOS') counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [galleryItems]);

  const filteredGallery = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return galleryItems.filter(item => {
      const isVid = item.type === 'video' || !!item.videoUrl || (item.category || '').toUpperCase() === 'VIDEOS';
      if (activeFilter === 'VIDEOS' && !isVid) return false;
      if (activeFilter === 'PHOTOS' && isVid) return false;
      if (activeFilter !== 'ALL' && activeFilter !== 'VIDEOS' && activeFilter !== 'PHOTOS') {
        if ((item.category || '').toUpperCase() !== activeFilter) return false;
      }
      if (q) {
        const hay = [item.title, item.titleEn, item.description, item.descriptionEn, item.location, item.categoryLabel, item.categoryLabelEn]
          .map(v => String(v || '').toLowerCase())
          .join(' ');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [galleryItems, activeFilter, searchQuery]);

  useEffect(() => {
    setLightboxIndex(null);
  }, [activeFilter, searchQuery]);

  const activeLightboxItem = lightboxIndex !== null ? filteredGallery[lightboxIndex] : null;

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

  if (loading && portalGallery === null) {
    return (
      <div className="gallery-page-container" style={{ paddingTop: 48, textAlign: 'center' }}>
        <Loading />
        <p className="muted" style={{ marginTop: 12 }}>{isMr ? 'गॅलरी लोड होत आहे…' : 'Loading ward gallery…'}</p>
      </div>
    );
  }

  const liveGalleryBanner = portalConfig?.galleryBannerUrl || portalConfig?.meta?.galleryBannerUrl || '';
  const galleryBanner = (() => {
    let raw = '';
    if (liveGalleryBanner) raw = liveGalleryBanner;
    else {
      try {
        const v = localStorage.getItem(`ward_gallery_banner_${user?.wardId || ''}_${getSavedPanelId(user?.wardId) || ''}`);
        if (v && !isCampaignStockUrl(v)) raw = v;
      } catch { /* ignore */ }
    }
    return resolveCitizenHeroUrl(raw, { demoMode: Boolean(portalConfig?.demoMode), ward });
  })();

  return (
    <div className="gallery-page-container">
      <section className={`gallery-banner-hero gallery-hero-pro ${galleryBanner ? 'has-banner' : ''}`}>
        {galleryBanner ? (
          <img
            className="gallery-banner-photo"
            src={galleryBanner}
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              e.currentTarget.closest('.gallery-banner-hero')?.classList.remove('has-banner');
            }}
          />
        ) : null}
        <div className="user-hero-shade gallery-hero-shade" aria-hidden="true" />
        <div className="gallery-banner-copy">
          <h1>{isMr ? 'प्रभाग विकास गॅलरी' : 'Ward Development Gallery'}</h1>
          <p>
            {isMr
              ? 'रस्ते, ड्रेनेज, पाणी पुरवठा, स्वच्छता, आरोग्य व सामाजिक विकास कामांचा सचित्र अहवाल'
              : 'Visual report of completed roads, drainage, water supply, health camps and civic initiatives'}
          </p>
        </div>
      </section>

      <div className="civic-dir-toolbar gallery-toolbar">
        <div className="civic-dir-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isMr ? 'विकास काम, ठिकाण किंवा प्रकार शोधा…' : 'Search works, location, category…'}
            aria-label={isMr ? 'गॅलरी शोधा' : 'Search gallery'}
          />
        </div>
        {(searchQuery || activeFilter !== 'ALL') && (
          <button
            type="button"
            className="civic-dir-reset"
            onClick={() => { setSearchQuery(''); setActiveFilter('ALL'); }}
          >
            {isMr ? 'रीसेट' : 'Reset'}
          </button>
        )}
      </div>

      <div className="nagar-gallery-filters gallery-filters-below">
          {[
            { id: 'ALL', label: isMr ? 'सर्व उपक्रम' : 'All Works' },
            { id: 'PHOTOS', label: isMr ? 'फोटो' : 'Photos' },
            { id: 'VIDEOS', label: isMr ? 'व्हिडीओ' : 'Videos' },
            { id: 'LEADERSHIP', label: isMr ? 'लोकप्रतिनिधी' : 'Leadership' },
            { id: 'DEVELOPMENT', label: isMr ? 'विकास व रस्ते' : 'Infra & Roads' },
            { id: 'WATER', label: isMr ? 'पाणी व स्वच्छता' : 'Water & Sanitation' },
            { id: 'HEALTH', label: isMr ? 'आरोग्य शिबीर' : 'Health Camps' },
            { id: 'SOCIAL', label: isMr ? 'पर्यावरण व सामाजिक' : 'Social & Green' },
          ].map((cat) => {
            const active = activeFilter === cat.id;
            const count = categoryCounts[cat.id] || 0;
            return (
              <button
                key={cat.id}
                type="button"
                className={`nagar-filter-pill ${active ? 'active' : ''}`}
                onClick={() => setActiveFilter(cat.id)}
              >
                <span>{cat.label}</span>
                {count > 0 && <span className="pill-count">{count}</span>}
              </button>
            );
          })}
      </div>

      {/* Gallery Cards Grid */}
      <section className="user-panel-card nagar-gallery-card">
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
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setLightboxIndex(index);
                  }}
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

      {/* Lightbox Modal */}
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
                    `${activeLightboxItem.title} - प्रभाग विकास अहवाल\n${activeLightboxItem.description}\nतपशील पहा: ${window.location.origin}`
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
    </div>
  );
}
